/* 文本整理器 Web 版核心引擎 (pure text transforms, no DOM) */
(function (root) {
  'use strict';

  const FULL_SPACE = '\u3000';

  function normalizeNewlines(text) {
    return String(text).replace(/\r\n?/g, '\n');
  }
  function splitLines(text) {
    return normalizeNewlines(text).split('\n');
  }
  function byteOf(ch) {
    const cp = ch.codePointAt(0);
    return cp <= 0x7f ? 1 : 2;
  }
  function byteLength(s) {
    let n = 0;
    for (const ch of s) n += byteOf(ch);
    return n;
  }
  function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* ---------- Protected-span helper (code / URL / email) ---------- */
  function withProtectedSpans(text, patterns, transformFn) {
    const tokens = [];
    const sentinel = '\uE000TE';
    let work = text;
    for (const re of patterns) {
      work = work.replace(re, m => {
        const idx = tokens.length;
        tokens.push(m);
        return `${sentinel}${idx}\uE001`;
      });
    }
    work = transformFn(work);
    for (let i = tokens.length - 1; i >= 0; i--) {
      const key = `${sentinel}${i}\uE001`;
      if (work.includes(key)) work = work.split(key).join(tokens[i]);
    }
    return work;
  }

  const CODE_AND_LINK_PATTERNS = [
    /```[\s\S]*?```/g,
    /`[^`\n]+`/g,
    /https?:\/\/[^\s\u4e00-\u9fff\u3000-\u303f\uff00-\uffef<>"'\)]+/gi,
    /ftp:\/\/[^\s\u4e00-\u9fff\u3000-\u303f\uff00-\uffef<>"'\)]+/gi,
    /\bwww\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s\u4e00-\u9fff\u3000-\u303f\uff00-\uffef<>"'\)]*)?/gi,
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
  ];

  /* ---------- 1. 空格与隐形字符整理 ---------- */
  function removeSpaces(text, mode) {
    const m = mode || 'all';
    let re;
    if (m === 'half') re = / /g;
    else if (m === 'full') re = /\u3000/g;
    else if (m === 'tab') re = /\t/g;
    else re = /[ \t\u3000]/g;
    return String(text).replace(re, '');
  }

  function cleanInvisible(text) {
    return normalizeNewlines(text)
      .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '')
      .replace(/[\u00A0\u2002-\u200A\u202F\u205F]/g, ' ')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }

  function stripChars(line, chars, side) {
    let a = 0, b = line.length;
    if (side !== 'end') {
      while (a < b && chars.includes(line[a])) a++;
    }
    if (side !== 'start') {
      while (b > a && chars.includes(line[b - 1])) b--;
    }
    return line.slice(a, b);
  }

  function trimParagraphs(text, side, kind) {
    const sd = side || 'both';
    const kd = kind || 'all';
    let chars = ` \t${FULL_SPACE}`;
    if (kd === 'half') chars = ' ';
    else if (kd === 'full') chars = FULL_SPACE;
    else if (kd === 'tab') chars = '\t';
    return splitLines(text).map(l => stripChars(l, chars, sd)).join('\n');
  }

  function indentParagraphs(text, unit, count) {
    let u = FULL_SPACE;
    if (unit === 'half') u = ' ';
    else if (unit === 'tab') u = '\t';
    const n = Math.max(0, Number(count) || 1);
    const prefix = u.repeat(n);
    return splitLines(text).map(l => (l === '' ? l : `${prefix}${l}`)).join('\n');
  }

  /* ---------- 2. 段落与空行 ---------- */
  function removeBlankLines(text, includeWhitespaceOnly) {
    if (includeWhitespaceOnly) {
      return splitLines(text).filter(l => l.trim() !== '').join('\n');
    }
    return splitLines(text).filter(l => l !== '').join('\n');
  }

  function trimEdgeBlankLines(lines) {
    let a = 0, b = lines.length;
    while (a < b && lines[a].trim() === '') a++;
    while (b > a && lines[b - 1].trim() === '') b--;
    return lines.slice(a, b);
  }

  function mergeBlankLines(text) {
    const lines = splitLines(text);
    const out = [];
    for (const l of lines) {
      if (l.trim() === '' && out.length && out[out.length - 1].trim() === '') continue;
      out.push(l);
    }
    return out.join('\n');
  }

  function singleBlankLine(text) {
    const lines = trimEdgeBlankLines(splitLines(text));
    const out = [];
    for (const l of lines) {
      if (l.trim() === '') {
        if (out.length && out[out.length - 1] !== '') out.push('');
      } else {
        if (out.length && out[out.length - 1] !== '') out.push('');
        out.push(l);
      }
    }
    return out.join('\n');
  }

  function addBlankBetween(text) {
    const lines = splitLines(text);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      out.push(lines[i]);
      if (i < lines.length - 1) out.push('');
    }
    return out.join('\n');
  }

  function mergeParagraphs(text) {
    return splitLines(text).map(l => stripChars(l, ` \t${FULL_SPACE}`, 'both')).filter(l => l !== '').join('');
  }

  function mergeLines(text) {
    const out = [];
    for (const line of splitLines(text)) {
      if (line.trim() === '') { out.push(''); continue; }
      const prev = out.length ? out[out.length - 1] : null;
      const startsSpace = /^[ \t\u3000]/.test(line);
      if (prev !== null && prev.trim() !== '' && !startsSpace) {
        out[out.length - 1] = `${prev}${line}`;
      } else {
        out.push(line);
      }
    }
    return out.join('\n');
  }

  function wrapParagraph(p, width) {
    const out = [];
    let cur = '', curBytes = 0;
    for (const ch of p) {
      const b = byteOf(ch);
      if (cur && curBytes + b > width) {
        out.push(cur);
        cur = ''; curBytes = 0;
      }
      cur += ch; curBytes += b;
    }
    if (cur || !out.length) out.push(cur);
    return out.join('\n');
  }

  function reflow(text, width) {
    const w = Math.max(2, Number(width) || 60);
    const lines = normalizeNewlines(text).split('\n');
    const paras = [];
    let buf = [];
    const flush = () => {
      if (!buf.length) return;
      const first = buf[0].replace(/\s+$/, '');
      const rest = buf.slice(1).map(l => l.trim());
      const joined = `${first}${rest.join('')}`;
      buf = [];
      if (joined === '') return;
      const m = joined.match(/^[ \t\u3000]*/);
      const prefix = m ? m[0] : '';
      const body = joined.slice(prefix.length);
      if (body !== '') paras.push({ prefix, body });
    };
    for (const l of lines) {
      if (l.trim() === '') flush(); else buf.push(l);
    }
    flush();
    if (!paras.length) return '';
    return paras.map(p => {
      const innerWidth = Math.max(2, w - byteLength(p.prefix));
      return wrapParagraph(p.body, innerWidth).split('\n').map(l => `${p.prefix}${l}`).join('\n');
    }).join('\n\n');
  }

  /* ---------- 3. 标点（上下文感知智能保护） ---------- */
  const H2F = {
    ',': '，', ';': '；', ':': '：', '?': '？', '!': '！', '.': '。',
    '(': '（', ')': '）', '[': '［', ']': '］', '{': '｛', '}': '｝', '<': '＜', '>': '＞'
  };
  const F2H = {};
  for (const k of Object.keys(H2F)) F2H[H2F[k]] = k;

  const FIVE = [',', ';', ':', '?', '!', '.'];
  const HAN_CHAR_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
  const CJK_CTX_RE = /[\u4e00-\u9fff\u3400-\u4dbf，。！？；：、（）【】《》“”‘’〈〉「」『』〔〕—…]/;

  function convertChars(text, dir, chars) {
    const map = dir === 'full2half' ? F2H : H2F;
    let out = '';
    for (const ch of String(text)) out += (chars.includes(ch) && map[ch]) ? map[ch] : ch;
    return out;
  }

  const SMART_PUNCT_PROTECT = [
    ...CODE_AND_LINK_PATTERNS,
    /^([ \t\u3000]*\d+)\.(?=[ \t]|[\u4e00-\u9fffA-Za-z]|$)/gm,
    /(?<=[。！？；;\s])\d+\.(?=[ \t])/g,
    /\b[vV]?\d+(?:\.\d+)+\b/g,
    /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g,
    /\b\d{1,2}:\d{2}(?::\d{2})?\b/g,
    /\b\d+:\d+\b/g,
    /\b(?:[A-Za-z]\.){2,}/g,
    /\b(?:e\.g|i\.e|vs|etc|Dr|Mr|Ms|Mrs|Prof|Inc|Ltd|Co|No)\./g,
    /\b[A-Za-z][A-Za-z0-9_-]*\.[A-Za-z][A-Za-z0-9._-]*\b/g,
    /\.{2,}/g
  ];

  function convertFive(text, dir, opts) {
    const o = opts || {};
    const src = String(text);
    if (dir === 'full2half') {
      return convertChars(src, 'full2half', FIVE.map(c => H2F[c]));
    }
    if (o.smart === false) {
      return convertChars(src, 'half2full', FIVE);
    }
    return withProtectedSpans(src, SMART_PUNCT_PROTECT, work => {
      const lines = normalizeNewlines(work).split('\n');
      return lines.map(line => {
        const lineHasHan = HAN_CHAR_RE.test(line);
        let out = '';
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (!FIVE.includes(ch)) {
            out += ch;
            continue;
          }
          const prev = line[i - 1] || '';
          const next = line[i + 1] || '';
          const adjacentCjk = CJK_CTX_RE.test(prev) || CJK_CTX_RE.test(next);
          if (ch === '.') {
            if (o.includePeriod === false) { out += ch; continue; }
            const afterTokenEnd = next === '' || /[\s\u3000”’》）】\)]/.test(next);
            const shouldConvert = CJK_CTX_RE.test(prev) || (lineHasHan && afterTokenEnd && !/[A-Za-z]/.test(next));
            out += shouldConvert ? '。' : ch;
          } else {
            out += (adjacentCjk || lineHasHan) ? H2F[ch] : ch;
          }
        }
        return out;
      }).join('\n');
    });
  }

  function normalizePunctuation(text) {
    return withProtectedSpans(normalizeNewlines(text), CODE_AND_LINK_PATTERNS, work => {
      let out = work.replace(/\.{3,}|。{3,}/g, '……');
      out = out.split('\n').map(line => {
        if (/^\s*[-*_]{3,}\s*$/.test(line) || /^\s*\|[-:|\s]+\|\s*$/.test(line)) return line;
        return line.replace(/(?<![-\w])-{2,}(?![-\w])/g, '——');
      }).join('\n');
      out = out
        .replace(/，{2,}/g, '，')
        .replace(/。{2,}/g, '。')
        .replace(/；{2,}/g, '；')
        .replace(/：{2,}/g, '：')
        .replace(/、{2,}/g, '、');
      return out;
    });
  }

  function convertQuotes(text, dir) {
    const src = String(text);
    if (dir === 'full2half') {
      return src.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    }
    const protect = [...CODE_AND_LINK_PATTERNS, /<[A-Za-z][^>\n]*>/g];
    return withProtectedSpans(src, protect, work => {
      const lines = normalizeNewlines(work).split('\n');
      let dq = true, sq = true;
      const out = lines.map(line => {
        if (line.trim() === '') {
          dq = true; sq = true;
          return line;
        }
        let res = '';
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            res += dq ? '“' : '”';
            dq = !dq;
          } else if (ch === "'") {
            const prev = line[i - 1] || '', next = line[i + 1] || '';
            const isApostrophe =
              (/[A-Za-z]/.test(prev) && /[A-Za-z]/.test(next)) ||
              (/[A-Za-z]/.test(prev) && (next === '' || /[\s.,;:!?]/.test(next)) && prev.toLowerCase() === 's' && sq) ||
              ((prev === '' || /[\s(\[]/.test(prev)) && /\d/.test(next) && sq);
            if (isApostrophe) {
              res += "'";
            } else {
              res += sq ? '‘' : '’';
              sq = !sq;
            }
          } else {
            res += ch;
          }
        }
        return res;
      });
      return out.join('\n');
    });
  }

  const QUOTE_PAIRS = {
    '「」→“”': [['「', '“'], ['」', '”']],
    '『』→“”': [['『', '“'], ['』', '”']],
    '「」→‘’': [['「', '‘'], ['」', '’']],
    '『』→‘’': [['『', '‘'], ['』', '’']],
    '“”→「」': [['“', '「'], ['”', '」']],
    '“”→『』': [['“', '『'], ['”', '』']],
    '‘’→「」': [['‘', '「'], ['’', '」']],
    '‘’→『』': [['‘', '『'], ['’', '』']],
    '<>→《》': [['<', '《'], ['>', '》']]
  };

  function mapQuoteStyle(text, pairs) {
    const src = String(text);
    if (!pairs || !pairs.length) return src;
    if (pairs === QUOTE_PAIRS['<>→《》']) {
      return src.replace(/<<|</g, '《').replace(/>>|>/g, '》');
    }
    const map = Object.create(null);
    for (const [a, b] of pairs) map[a] = b;
    let out = '';
    for (const ch of src) out += map[ch] || ch;
    return out;
  }

  function reverseQuotes(text, which) {
    const src = String(text);
    if (which === 'double') return src.replace(/[“”]/g, c => c === '“' ? '”' : '“');
    if (which === 'single') return src.replace(/[‘’]/g, c => c === '‘' ? '’' : '‘');
    return src.replace(/[“”‘’]/g, c => ({ '“': '”', '”': '“', '‘': '’', '’': '‘' }[c]));
  }

  /* ---------- 4. 代码 / 字符 / 繁简转换 ---------- */
  function fullwidthToHalfwidth(text) {
    let out = '';
    for (const ch of String(text)) {
      const cp = ch.codePointAt(0);
      if (cp === 0x3000) out += ' ';
      else if (cp >= 0xff01 && cp <= 0xff5e) out += String.fromCharCode(cp - 0xfee0);
      else out += ch;
    }
    return out;
  }
  function halfwidthToFullwidth(text) {
    let out = '';
    for (const ch of String(text)) {
      const cp = ch.codePointAt(0);
      if (cp === 0x20) out += FULL_SPACE;
      else if (cp >= 0x21 && cp <= 0x7e) out += String.fromCharCode(cp + 0xfee0);
      else out += ch;
    }
    return out;
  }
  function convertAlnum(text, kind) {
    const src = String(text);
    if (kind === 'full2half-letter') return src.replace(/[Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (kind === 'half2full-letter') return src.replace(/[A-Za-z]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
    if (kind === 'full2half-digit') return src.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (kind === 'half2full-digit') return src.replace(/[0-9]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
    if (kind === 'full2half-alnum') return src.replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (kind === 'half2full-alnum') return src.replace(/[A-Za-z0-9]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
    if (kind === 'upper') return src.replace(/[a-z]/g, c => c.toUpperCase());
    if (kind === 'lower') return src.replace(/[A-Z]/g, c => c.toLowerCase());
    if (kind === 'title') {
      return src.replace(/\b([A-Za-z])([A-Za-z']*)/g, (_, first, rest) => `${first.toUpperCase()}${rest.toLowerCase()}`);
    }
    return src;
  }

  function applyDictPass(text, charMap, phrasePack) {
    const src = String(text);
    if (!charMap && (!phrasePack || !phrasePack.maxLen)) return src;
    const pMap = phrasePack && phrasePack.map;
    const maxLen = (phrasePack && phrasePack.maxLen) || 0;
    if (!maxLen) {
      let out = '';
      for (const ch of src) out += (charMap && charMap[ch]) || ch;
      return out;
    }
    let out = '';
    const n = src.length;
    let i = 0;
    while (i < n) {
      let matched = false;
      const limit = Math.min(maxLen, n - i);
      for (let len = limit; len >= 2; len--) {
        const sub = src.slice(i, i + len);
        const repl = pMap[sub];
        if (repl !== undefined) {
          out += repl;
          i += len;
          matched = true;
          break;
        }
      }
      if (!matched) {
        const ch = src[i];
        out += (charMap && charMap[ch]) || ch;
        i += 1;
      }
    }
    return out;
  }

  function convertChinese(text, mode) {
    const dict = root.TE_DICT;
    if (!dict) return String(text);
    const m = mode || 't2s';
    if (m === 't2s') return applyDictPass(text, dict.t2s, dict.t2sPhrases);
    if (m === 's2t') return applyDictPass(text, dict.s2t, dict.s2tPhrases);
    if (m === 's2tw') {
      const out = applyDictPass(text, dict.s2t, dict.s2tPhrases);
      return applyDictPass(out, dict.t2tw, dict.twPhrases);
    }
    if (m === 's2twp') {
      let out = applyDictPass(text, dict.s2t, dict.s2tPhrases);
      out = applyDictPass(out, dict.t2tw, dict.twPhrases);
      return applyDictPass(out, null, dict.twpPhrases);
    }
    if (m === 's2hk') {
      const out = applyDictPass(text, dict.s2t, dict.s2tPhrases);
      return applyDictPass(out, dict.t2hk, dict.hkPhrases);
    }
    if (m === 'tw2sp') {
      const out = applyDictPass(text, null, dict.tw2spPhrases);
      return applyDictPass(out, dict.t2s, dict.t2sPhrases);
    }
    return String(text);
  }
  function t2s(text) { return convertChinese(text, 't2s'); }
  function s2t(text) { return convertChinese(text, 's2t'); }

  function numberToChinese(num, opts) {
    const upper = Boolean(opts && opts.upper);
    const digits = upper ? '零壹贰叁肆伍陆柒捌玖' : '零一二三四五六七八九';
    const units = upper ? ['', '拾', '佰', '仟'] : ['', '十', '百', '千'];
    const bigUnits = upper ? ['', '萬', '億', '兆', '京'] : ['', '万', '亿', '兆', '京'];
    let s = String(num).replace(/[^0-9]/g, '');
    if (!s) return '';
    s = s.replace(/^0+/, '') || '0';
    if (s === '0') return digits[0];
    const sections = [];
    for (let end = s.length; end > 0; end -= 4) {
      sections.unshift(s.slice(Math.max(0, end - 4), end));
    }
    if (sections.length > bigUnits.length) {
      return Array.from(s).map(ch => digits[Number(ch)]).join('');
    }
    function sectionToZh(sec, isTop) {
      let res = '', zeroPending = false;
      const len = sec.length;
      for (let i = 0; i < len; i++) {
        const d = Number(sec[i]);
        const pos = len - 1 - i;
        if (d === 0) {
          if (res !== '') zeroPending = true;
        } else {
          if (zeroPending) { res += digits[0]; zeroPending = false; }
          let dStr = digits[d];
          if (!upper && isTop && d === 1 && pos === 1 && res === '') dStr = '';
          res += `${dStr}${units[pos]}`;
        }
      }
      return res;
    }
    let out = '', needZeroBeforeNext = false;
    for (let idx = 0; idx < sections.length; idx++) {
      const sec = sections[idx];
      const secVal = Number(sec);
      const bigIdx = sections.length - 1 - idx;
      if (secVal === 0) {
        if (out !== '') needZeroBeforeNext = true;
        continue;
      }
      const isTop = out === '';
      if (!isTop && (needZeroBeforeNext || secVal < 1000)) out += digits[0];
      needZeroBeforeNext = false;
      out += `${sectionToZh(sec, isTop)}${bigUnits[bigIdx]}`;
    }
    return out;
  }

  /* ---------- 5. HTML / Markdown / 文本 ---------- */
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function textToHtml(text, wholeDoc) {
    const lines = splitLines(text).map(line =>
      escapeHtml(line).replace(/\t/g, '&nbsp;&nbsp;&nbsp;&nbsp;').replace(/ /g, '&nbsp;')
    );
    const body = lines.map(l => `${l}<br>`).join('\n');
    if (wholeDoc === false) return body;
    return `<Html>\n${body}\n</Html>\n`;
  }

  const HTML_ENTITIES = {
    nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", amp: '&',
    mdash: '—', ndash: '–', hellip: '…', ldquo: '“', rdquo: '”',
    lsquo: '‘', rsquo: '’', copy: '©', reg: '®', trade: '™',
    times: '×', divide: '÷', middot: '·', bull: '•', deg: '°',
    plusmn: '±', laquo: '«', raquo: '»', yen: '¥', euro: '€', pound: '£'
  };

  function decodeEntities(s) {
    return String(s).replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-zA-Z]+));/g, (full, hex, dec, name) => {
      if (hex !== undefined) {
        const cp = parseInt(hex, 16);
        if (cp >= 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)) return String.fromCodePoint(cp);
        return full;
      }
      if (dec !== undefined) {
        const cp = Number(dec);
        if (Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)) return String.fromCodePoint(cp);
        return full;
      }
      const mapped = HTML_ENTITIES[name.toLowerCase()];
      return mapped !== undefined ? mapped : full;
    });
  }

  function htmlToText(html) {
    let s = normalizeNewlines(html);
    s = s.replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    s = s.replace(/<\/(td|th)\s*>\s*<(td|th)\b/gi, '\t<$2');
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<\/(p|div|tr|li|h[1-6]|blockquote|pre)\s*>/gi, '\n');
    s = s.replace(/<hr\s*\/?>/gi, '\n');
    s = s.replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, '');
    s = decodeEntities(s);
    s = s.split('\n').map(l => l.replace(/[ \t]+$/g, '')).join('\n');
    s = s.replace(/^\s*\n+/, '').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '');
    return s;
  }

  function markdownToText(md) {
    let s = normalizeNewlines(md);
    s = s.replace(/^```[^\n]*\n([\s\S]*?)^```\s*$/gm, '$1');
    s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    s = s.replace(/`([^`\n]+)`/g, '$1');
    s = s.replace(/^#{1,6}\s+/gm, '');
    s = s.replace(/^>\s?/gm, '');
    s = s.replace(/(\*\*|__)(.*?)\1/g, '$2');
    s = s.replace(/~~(.*?)~~/g, '$1');
    s = s.replace(/(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)/g, '$1');
    s = s.replace(/^\s*[-*_]{3,}\s*$/gm, '');
    return mergeBlankLines(s).trim();
  }

  /* ---------- 6. 统计 ---------- */
  function splitKeywords(s, delim) {
    if (!s) return [];
    const d = delim || '/';
    return String(s).split(d).filter(k => k !== '');
  }
  function countOccurrences(text, needle) {
    if (!needle) return 0;
    let count = 0, pos = text.indexOf(needle);
    while (pos !== -1) { count++; pos = text.indexOf(needle, pos + needle.length); }
    return count;
  }
  function stats(text, keywords, delim) {
    const src = String(text);
    let full = 0, half = 0, lines = 0;
    for (const ch of src) {
      if (ch === '\r') continue;
      if (ch === '\n') { lines++; continue; }
      if (ch.codePointAt(0) > 127) full++; else half++;
    }
    const bytes = full * 2 + half + lines * 2;
    const kw = {};
    for (const k of splitKeywords(keywords, delim)) kw[k] = countOccurrences(src, k);
    return { full, half, lines, bytes, keywords: kw };
  }

  function analyzeText(text, keywords, delim) {
    const src = normalizeNewlines(text);
    const base = stats(src, keywords, delim);
    const chars = Array.from(src.replace(/\n/g, '')).length;
    const charsNoSpace = Array.from(src.replace(/[\s\u3000]/g, '')).length;
    const cjkChars = (src.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    const latinWords = (src.match(/[A-Za-z]+(?:['’\-][A-Za-z]+)*/g) || []).length;
    const digits = (src.match(/\d+(?:\.\d+)?/g) || []).length;
    const lineList = src === '' ? [] : src.split('\n');
    const totalLines = lineList.length;
    const nonEmptyLines = lineList.filter(l => l.trim() !== '').length;
    const paragraphs = src.trim() === '' ? 0 : src.trim().split(/\n\s*\n+/).length;
    let utf8Bytes = 0;
    for (const ch of src) {
      const cp = ch.codePointAt(0);
      if (cp <= 0x7f) utf8Bytes += 1;
      else if (cp <= 0x7ff) utf8Bytes += 2;
      else if (cp <= 0xffff) utf8Bytes += 3;
      else utf8Bytes += 4;
    }
    const readUnits = cjkChars + latinWords;
    const readMinutes = readUnits === 0 ? 0 : Math.max(1, Math.ceil(readUnits / 400));
    return {
      chars, charsNoSpace, cjkChars, latinWords, digits,
      lines: totalLines, nonEmptyLines, paragraphs,
      full: base.full, half: base.half,
      gbkBytes: base.bytes, utf8Bytes,
      readMinutes, keywords: base.keywords
    };
  }

  /* ---------- 7. 查找替换 ---------- */
  function unescapePlain(s) {
    return String(s).replace(/\\([ntr\\])/g, (_, ch) => {
      if (ch === 'n') return '\n';
      if (ch === 't') return '\t';
      if (ch === 'r') return '\r';
      return '\\';
    });
  }

  function replaceAll(text, find, repl, opts) {
    const o = opts || {};
    const src = String(text);
    if (!find) return src;
    const flags = o.matchCase ? 'g' : 'gi';
    const re = new RegExp(escapeRegex(find), flags);
    const replacement = String(repl || '');
    return src.replace(re, () => replacement);
  }

  function multiReplace(text, findList, replList, opts) {
    const o = opts || {};
    const d = o.delim || '/';
    const rawFinds = findList ? String(findList).split(d) : [];
    const rawRepls = replList !== undefined && replList !== null ? String(replList).split(d) : [];
    const pairs = [];
    for (let i = 0; i < rawFinds.length; i++) {
      if (rawFinds[i] === '') continue;
      pairs.push([rawFinds[i], rawRepls[i] !== undefined ? rawRepls[i] : '']);
    }
    if (!pairs.length) return String(text);

    if (o.simultaneous === false) {
      let out = String(text);
      for (const [f, r] of pairs) out = replaceAll(out, f, r, o);
      return out;
    }

    const sorted = pairs.slice().sort((a, b) => b[0].length - a[0].length);
    const lookup = Object.create(null);
    for (const [f, r] of sorted) {
      const key = o.matchCase ? f : f.toLowerCase();
      if (!(key in lookup)) lookup[key] = r;
    }
    const re = new RegExp(sorted.map(([f]) => escapeRegex(f)).join('|'), o.matchCase ? 'g' : 'gi');
    return String(text).replace(re, m => {
      const key = o.matchCase ? m : m.toLowerCase();
      return lookup[key] !== undefined ? lookup[key] : m;
    });
  }

  function boundaryReplace(text, upper, lower, repl) {
    const src = String(text);
    if (!upper || !lower) return src;
    let out = '', pos = 0;
    while (true) {
      const a = src.indexOf(upper, pos);
      if (a === -1) break;
      const b = src.indexOf(lower, a + upper.length);
      if (b === -1) break;
      out += `${src.slice(pos, a)}${repl || ''}`;
      pos = b + lower.length;
    }
    return `${out}${src.slice(pos)}`;
  }

  function buildFindRegex(find, opts) {
    const o = opts || {};
    const rawNeedle = String(find || '');
    if (!rawNeedle) return null;
    const flags = o.matchCase ? 'g' : 'gi';
    if (o.regex) return new RegExp(rawNeedle, flags);
    const needle = o.escapeSeq ? unescapePlain(rawNeedle) : rawNeedle;
    if (!needle) return null;
    return new RegExp(escapeRegex(needle), flags);
  }

  function expandRegexReplacement(template, match, captures, offset, source, groups) {
    return template.replace(/\$(?:\$|&|`|'|(\d{1,2})|<([^>]+)>)/g, (tok, numStr, groupName) => {
      if (tok === '$$') return '$';
      if (tok === '$&') return match;
      if (tok === '$`') return source.slice(0, offset);
      if (tok === "$'") return source.slice(offset + match.length);
      if (groupName !== undefined) return (groups && groups[groupName] !== undefined) ? groups[groupName] : '';
      if (numStr !== undefined) {
        const idx = Number(numStr);
        if (idx >= 1 && idx <= captures.length) return captures[idx - 1] !== undefined ? captures[idx - 1] : '';
        if (numStr.length === 2) {
          const first = Number(numStr[0]);
          if (first >= 1 && first <= captures.length) {
            return `${captures[first - 1] !== undefined ? captures[first - 1] : ''}${numStr[1]}`;
          }
        }
        return tok;
      }
      return tok;
    });
  }

  function findMatches(text, find, opts = {}, maxHits = 5000) {
    const source = String(text);
    const re = buildFindRegex(find, opts);
    if (!re) return [];
    const hits = [];
    let m;
    while ((m = re.exec(source)) !== null) {
      hits.push({ start: m.index, end: m.index + m[0].length, match: m[0] });
      if (hits.length >= maxHits) break;
      if (m[0].length === 0) re.lastIndex += 1;
    }
    return hits;
  }

  function findReplace(text, find, repl, opts = {}) {
    const source = String(text);
    const re = buildFindRegex(find, opts);
    if (!re) return { text: source, count: 0 };
    const rawRepl = String(repl || '');
    const replacement = (!opts.regex && opts.escapeSeq) ? unescapePlain(rawRepl) : rawRepl;
    let count = 0;
    const result = source.replace(re, (...args) => {
      count += 1;
      if (!opts.regex) return replacement;
      const match = args[0];
      const last = args[args.length - 1];
      const hasGroups = last !== null && typeof last === 'object';
      const groups = hasGroups ? last : undefined;
      const fullStr = hasGroups ? args[args.length - 2] : args[args.length - 1];
      const offset = hasGroups ? args[args.length - 3] : args[args.length - 2];
      const captures = args.slice(1, hasGroups ? -3 : -2);
      return expandRegexReplacement(replacement, match, captures, offset, fullStr, groups);
    });
    return { text: result, count };
  }

  /* ---------- 8. 插入 / 删除行 / 代码 ---------- */
  function insertAtParagraphs(text, str, where) {
    const w = where || 'start';
    return splitLines(text).map(l => {
      if (l === '') return l;
      return w === 'end' ? `${l}${str}` : `${str}${l}`;
    }).join('\n');
  }
  function deleteLines(text, n, from) {
    const num = Math.max(0, Number(n) || 0);
    const lines = splitLines(text);
    return (from === 'end' ? lines.slice(0, Math.max(0, lines.length - num)) : lines.slice(num)).join('\n');
  }

  function stripCppLiteralsAndComments(line, state) {
    let out = '', i = 0;
    while (i < line.length) {
      if (state.inBlockComment) {
        const end = line.indexOf('*/', i);
        if (end === -1) return out;
        state.inBlockComment = false;
        i = end + 2;
        continue;
      }
      const ch = line[i], next = line[i + 1] || '';
      if (ch === '/' && next === '/') break;
      if (ch === '/' && next === '*') { state.inBlockComment = true; i += 2; continue; }
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i += 1;
        while (i < line.length) {
          if (line[i] === '\\') { i += 2; continue; }
          if (line[i] === quote) { i += 1; break; }
          i += 1;
        }
        continue;
      }
      out += ch;
      i += 1;
    }
    return out;
  }

  function reindentCpp(text) {
    const lines = splitLines(text);
    let level = 0;
    const state = { inBlockComment: false };
    const closes = /^[})]/;
    return lines.map(raw => {
      const t = raw.trim();
      if (t === '') return '';
      const clean = stripCppLiteralsAndComments(t, state);
      let lv = level;
      if (closes.test(clean.trim())) lv = Math.max(0, lv - 1);
      const res = `${'\t'.repeat(lv)}${t}`;
      const openCount = (clean.match(/[{(]/g) || []).length;
      const closeCount = (clean.match(/[})]/g) || []).length;
      level = Math.max(0, level + openCount - closeCount);
      return res;
    }).join('\n');
  }

  /* ---------- 9. 中文空格 / 中英间距 / PDF 断行 / 去重排序 / 编号 / 脱敏 / 提取 ---------- */
  const HAN_RE = '[\u4e00-\u9fff\u3400-\u4dbf]';
  const CJK_PUNCT_RE = '[，。！？；：、（）【】《》“”‘’〈〉「」『』〔〕—…]';

  function removeCjkSpaces(text) {
    let out = normalizeNewlines(text);
    const pair1 = new RegExp(`(${HAN_RE})[ \\t\\u3000]+(${HAN_RE})`, 'g');
    const pair2 = new RegExp(`(${CJK_PUNCT_RE})[ \\t\\u3000]+`, 'g');
    const pair3 = new RegExp(`[ \\t\\u3000]+(${CJK_PUNCT_RE})`, 'g');
    let prev;
    do {
      prev = out;
      out = out.replace(pair1, '$1$2').replace(pair2, '$1').replace(pair3, '$1');
    } while (out !== prev);
    return out;
  }

  function panguSpacing(text) {
    return withProtectedSpans(normalizeNewlines(text), CODE_AND_LINK_PATTERNS, work => {
      const cjkToAlnum = new RegExp(`(${HAN_RE})([A-Za-z0-9])`, 'g');
      const alnumToCjk = new RegExp(`([A-Za-z0-9%])(${HAN_RE})`, 'g');
      let out = work.replace(cjkToAlnum, '$1 $2').replace(alnumToCjk, '$1 $2');
      out = out.replace(new RegExp(`(${HAN_RE})[ \\t]{2,}([A-Za-z0-9])`, 'g'), '$1 $2');
      out = out.replace(new RegExp(`([A-Za-z0-9%])[ \\t]{2,}(${HAN_RE})`, 'g'), '$1 $2');
      return out;
    });
  }

  const DECORATED_NUM_RE = /^[-—–·•]\s*(\d{1,4})\s*[-—–·•]$/;
  const PAGE_ZH_RE = /^第\s*\d+\s*页(?:\s*[/／]\s*(?:共\s*)?\d+\s*页?|\s*共\s*\d+\s*页?)?$/;
  const PAGE_EN_RE = /^Page\s+\d+(?:\s*(?:of|\/)\s*\d+)?$/i;

  function isPageNoiseLine(trimmed) {
    const dec = DECORATED_NUM_RE.exec(trimmed);
    if (dec) {
      const num = Number(dec[1]);
      if (num >= 1900 && num <= 2099) return false;
      return true;
    }
    return PAGE_ZH_RE.test(trimmed) || PAGE_EN_RE.test(trimmed);
  }

  function fixPdfLineBreaks(text, opts = {}) {
    const lines = splitLines(text);
    const out = [];
    const stripPageNoise = opts.stripPageNoise !== false;
    const endSentenceRe = /[。！？：；…!?:;][”’》）】\)]?$/;
    const listStartRe = /^(\s*)((?:\d+\.(?!\d)|\d+[、\)）]|[（(][一二三四五六七八九十百\d]+[）)]|[一二三四五六七八九十]+、|[•·▪■◆]|[-*]\s+|#{1,6}\s+|>\s*))/;
    const isAsciiChar = ch => /[A-Za-z0-9.,;:!?()[\]{}'"%\/-]/.test(ch);
    let inFence = false;

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();
      if (/^```/.test(trimmed)) { inFence = !inFence; out.push(raw); continue; }
      if (inFence) { out.push(raw); continue; }
      if (trimmed === '') {
        if (out.length && out[out.length - 1] !== '') out.push('');
        continue;
      }
      if (stripPageNoise && isPageNoiseLine(trimmed)) continue;
      if (out.length === 0 || out[out.length - 1] === '') { out.push(trimmed); continue; }
      const prev = out[out.length - 1];
      const isNewBlock = endSentenceRe.test(prev) || listStartRe.test(raw) || /^\u3000{2}/.test(raw) || DECORATED_NUM_RE.test(prev) || DECORATED_NUM_RE.test(trimmed);
      if (isNewBlock) {
        out.push(trimmed);
      } else if (/[A-Za-z]-$/.test(prev) && /^[a-z]/.test(trimmed)) {
        out[out.length - 1] = `${prev.slice(0, -1)}${trimmed}`;
      } else {
        const lastCh = prev.slice(-1);
        const firstCh = trimmed.slice(0, 1);
        const joiner = isAsciiChar(lastCh) && isAsciiChar(firstCh) ? ' ' : '';
        out[out.length - 1] = `${prev}${joiner}${trimmed}`;
      }
    }
    return out.join('\n');
  }

  function dedupeLines(text, keepBlanks = true) {
    const lines = splitLines(text);
    const seen = new Set();
    const out = [];
    for (const line of lines) {
      if (line.trim() === '') { if (keepBlanks) out.push(line); continue; }
      if (seen.has(line)) continue;
      seen.add(line);
      out.push(line);
    }
    return out.join('\n');
  }

  function sortLines(text, dir = 'asc') {
    const lines = splitLines(text).filter(l => l.trim() !== '');
    lines.sort((a, b) => a.localeCompare(b, 'zh-CN'));
    if (dir === 'desc') lines.reverse();
    return lines.join('\n');
  }

  function renumberLists(text) {
    const lines = splitLines(text);
    const patterns = [
      { kind: 'arabicDot', re: /^([ \t\u3000]*)(\d+)(\.[ \t]*)/, fmt: (ind, n, sep) => `${ind}${n}${sep}` },
      { kind: 'arabicDun', re: /^([ \t\u3000]*)(\d+)(、[ \t]*)/, fmt: (ind, n, sep) => `${ind}${n}${sep}` },
      { kind: 'parenArabic', re: /^([ \t\u3000]*)([（(])(\d+)([）)][ \t]*)/, fmt: (ind, n, open, close) => `${ind}${open}${n}${close}` },
      { kind: 'zhDun', re: /^([ \t\u3000]*)([一二三四五六七八九十百]+)(、[ \t]*)/, fmt: (ind, n, sep) => `${ind}${numberToChinese(n)}${sep}` },
      { kind: 'parenZh', re: /^([ \t\u3000]*)([（(])([一二三四五六七八九十百]+)([）)][ \t]*)/, fmt: (ind, n, open, close) => `${ind}${open}${numberToChinese(n)}${close}` }
    ];
    const counters = Object.create(null);
    return lines.map(line => {
      if (line.trim() === '') {
        for (const k of Object.keys(counters)) delete counters[k];
        return line;
      }
      for (const p of patterns) {
        const m = line.match(p.re);
        if (!m) continue;
        const key = `${p.kind}:${m[1].length}`;
        for (const k of Object.keys(counters)) {
          if (Number(k.split(':')[1]) > m[1].length) delete counters[k];
        }
        counters[key] = (counters[key] || 0) + 1;
        const rest = line.slice(m[0].length);
        if (p.kind === 'parenArabic' || p.kind === 'parenZh') {
          return `${p.fmt(m[1], counters[key], m[2], m[4])}${rest}`;
        }
        return `${p.fmt(m[1], counters[key], m[3])}${rest}`;
      }
      return line;
    }).join('\n');
  }

  function maskSensitive(text, opts = {}) {
    let out = String(text);
    const all = opts.all || (!opts.phone && !opts.email && !opts.idCard && !opts.bankCard);
    if (all || opts.idCard) {
      out = out.replace(/(?<!\d)([1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[0-9Xx])(?!\d)/g, m => `${m.slice(0, 4)}**********${m.slice(-4)}`);
    }
    if (all || opts.bankCard) {
      out = out.replace(/(?<!\d)(\d{16,19})(?!\d)/g, m => `${m.slice(0, 4)}${'*'.repeat(m.length - 8)}${m.slice(-4)}`);
    }
    if (all || opts.phone) {
      out = out.replace(/(?<!\d)(1[3-9]\d)(\d{4})(\d{4})(?!\d)/g, '$1****$3');
    }
    if (all || opts.email) {
      out = out.replace(/\b([A-Za-z0-9._%+-])([A-Za-z0-9._%+-]*)(@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, '$1***$3');
    }
    return out;
  }

  function extractInfo(text, kind) {
    const src = normalizeNewlines(text);
    let items = [];
    if (kind === 'urls') {
      items = src.match(/https?:\/\/[^\s\u4e00-\u9fff\u3000-\u303f\uff00-\uffef<>"'\)]+/gi) || [];
    } else if (kind === 'emails') {
      items = src.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
    } else if (kind === 'headings') {
      items = src.split('\n').map(l => l.trim()).filter(l =>
        /^#{1,6}\s+/.test(l) || /^第[一二三四五六七八九十百\d]+[章节部分篇]/.test(l) || /^[一二三四五六七八九十]+、/.test(l)
      );
    } else if (kind === 'numbers') {
      items = src.match(/(?<!\w)\d+(?:,\d{3})*(?:\.\d+)?%?(?!\w)/g) || [];
    }
    return Array.from(new Set(items));
  }

  /* ---------- 10. 中文排版体检（Lint） ---------- */
  function offsetToLineCol(lines, offset) {
    let acc = 0;
    for (let i = 0; i < lines.length; i++) {
      const len = lines[i].length;
      if (offset <= acc + len) return { line: i + 1, col: offset - acc + 1 };
      acc += len + 1;
    }
    return { line: lines.length, col: 1 };
  }

  function collectRegexSamples(src, lines, re, limit = 8) {
    const samples = [];
    let count = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
      count += 1;
      if (samples.length < limit) {
        const pos = offsetToLineCol(lines, m.index);
        const lineText = lines[pos.line - 1] || '';
        const s0 = Math.max(0, pos.col - 10);
        const s1 = Math.min(lineText.length, pos.col + m[0].length + 12);
        samples.push({
          line: pos.line, col: pos.col,
          start: m.index, end: m.index + Math.max(1, m[0].length),
          snippet: lineText.slice(s0, s1)
        });
      }
      if (m[0].length === 0) re.lastIndex += 1;
    }
    return { count, samples };
  }

  function checkUnmatchedPairs(src, lines) {
    const openToClose = { '“': '”', '‘': '’', '（': '）', '【': '】', '《': '》', '「': '」', '『': '』', '(': ')', '[': ']' };
    const closeToOpen = {};
    for (const [o, c] of Object.entries(openToClose)) closeToOpen[c] = o;
    const stack = [], issues = [];
    let inFence = false, offset = 0;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (/^\s*```/.test(line)) { inFence = !inFence; offset += line.length + 1; continue; }
      if (inFence) { offset += line.length + 1; continue; }
      for (let ci = 0; ci < line.length; ci++) {
        const ch = line[ci];
        if (openToClose[ch]) {
          stack.push({ ch, line: li + 1, col: ci + 1, start: offset + ci });
        } else if (closeToOpen[ch]) {
          const expected = closeToOpen[ch];
          let foundIdx = -1;
          for (let k = stack.length - 1; k >= 0; k--) {
            if (stack[k].ch === expected) { foundIdx = k; break; }
          }
          if (foundIdx === -1) {
            issues.push({ line: li + 1, col: ci + 1, start: offset + ci, end: offset + ci + 1, snippet: `多余右符号 ${ch}（第 ${li + 1} 行）` });
          } else {
            while (stack.length - 1 > foundIdx) {
              const u = stack.pop();
              issues.push({ line: u.line, col: u.col, start: u.start, end: u.start + 1, snippet: `未闭合 ${u.ch}（第 ${u.line} 行）` });
            }
            stack.pop();
          }
        }
      }
      offset += line.length + 1;
    }
    for (const u of stack) {
      issues.push({ line: u.line, col: u.col, start: u.start, end: u.start + 1, snippet: `未闭合 ${u.ch}（第 ${u.line} 行）` });
    }
    return issues;
  }

  function lintText(text) {
    const src = normalizeNewlines(text);
    if (!src.trim()) return [];
    const lines = src.split('\n');
    const issues = [];
    const push = (rule, severity, label, data, fixStep) => {
      if (!data.count) return;
      issues.push({ rule, severity, label, count: data.count, samples: data.samples, fixStep: fixStep || null });
    };

    push('invisibleChars', 'warn', '隐形字符 / 零宽空格 / NBSP', collectRegexSamples(
      src, lines, /[\u200B-\u200D\u2060\uFEFF\u00AD\u00A0\u2002-\u200A\u202F\u205F]/g
    ), 'cleanInvisible');

    const pairIssues = checkUnmatchedPairs(src, lines);
    if (pairIssues.length) {
      issues.push({ rule: 'unmatchedPairs', severity: 'error', label: '引号或括号未闭合', count: pairIssues.length, samples: pairIssues.slice(0, 8), fixStep: null });
    }

    const smartFixed = convertFive(src, 'half2full');
    if (smartFixed !== src) {
      const samples = [];
      let count = 0;
      for (let i = 0; i < src.length && i < smartFixed.length; i++) {
        if (src[i] !== smartFixed[i]) {
          count += 1;
          if (samples.length < 8) {
            const pos = offsetToLineCol(lines, i);
            const lt = lines[pos.line - 1] || '';
            samples.push({ line: pos.line, col: pos.col, start: i, end: i + 1, snippet: lt.slice(Math.max(0, pos.col - 10), pos.col + 12) });
          }
        }
      }
      push('halfPunctInCjk', 'warn', '中文语境残留半角标点', { count, samples }, 'punct5');
    }

    push('straightQuotes', 'info', '半角直引号 "', collectRegexSamples(src, lines, /"/g), 'punctQuotes');

    push('cjkInnerSpace', 'warn', '中文字符或标点间多余空格', collectRegexSamples(
      src, lines, new RegExp(`(?:${HAN_RE}[ \\t\\u3000]+${HAN_RE}|${CJK_PUNCT_RE}[ \\t\\u3000]+|[ \\t\\u3000]+${CJK_PUNCT_RE})`, 'g')
    ), 'removeCjkSpaces');

    push('missingPanguSpace', 'info', '中英文 / 数字混排缺少空格', collectRegexSamples(
      src, lines, new RegExp(`(?:${HAN_RE}[A-Za-z0-9]|[A-Za-z0-9%]${HAN_RE})`, 'g')
    ), 'panguSpacing');

    push('fullwidthAlnum', 'warn', '全角英文字母或数字残留', collectRegexSamples(src, lines, /[Ａ-Ｚａ-ｚ０-９]+/g), 'full2halfAlnum');

    if (normalizePunctuation(src) !== src) {
      push('ellipsisDash', 'info', '不规范省略号 / 破折号 / 重复标点', collectRegexSamples(
        src, lines, /\.{3,}|。{2,}|，{2,}|；{2,}|：{2,}|、{2,}|(?<![-\w])-{2,}(?![-\w])/g
      ), 'normalizePunct');
    }

    push('trailingSpaces', 'info', '行尾多余空格', collectRegexSamples(src, lines, /[ \t\u3000]+$/gm), 'trimEnd');
    push('duplicateWords', 'warn', '疑似重复字（如 的的 / 了了）', collectRegexSamples(src, lines, /(的{2,}|了{2,}|是{2,}|在{2,}|和{2,}|与{2,})/g), null);

    const gapSamples = [];
    let lastNum = null, lastIndent = -1, offset = 0;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.trim() === '') {
        lastNum = null;
      } else {
        const m = l.match(/^([ \t\u3000]*)(\d+)\.(?!\d)/);
        if (m) {
          const ind = m[1].length, n = Number(m[2]);
          if (lastNum !== null && ind === lastIndent && n !== lastNum + 1) {
            gapSamples.push({ line: i + 1, col: ind + 1, start: offset + ind, end: offset + m[0].length, snippet: `序号跳号：${lastNum}. → ${n}.` });
          }
          lastNum = n; lastIndent = ind;
        }
      }
      offset += l.length + 1;
    }
    if (gapSamples.length) {
      push('numberingGap', 'warn', '编号列表存在跳号', { count: gapSamples.length, samples: gapSamples.slice(0, 8) }, 'renumberLists');
    }
    return issues;
  }

  /* ---------- 11. 修改前后 Diff 对比 ---------- */
  function diffInline(a, b) {
    if (a === b) return [{ type: 'eq', text: a }];
    const arrA = Array.from(a), arrB = Array.from(b);
    let start = 0;
    while (start < arrA.length && start < arrB.length && arrA[start] === arrB[start]) start++;
    let endA = arrA.length, endB = arrB.length;
    while (endA > start && endB > start && arrA[endA - 1] === arrB[endB - 1]) { endA--; endB--; }
    const midA = arrA.slice(start, endA), midB = arrB.slice(start, endB);
    const prefix = start > 0 ? [{ type: 'eq', text: arrA.slice(0, start).join('') }] : [];
    const suffix = endA < arrA.length ? [{ type: 'eq', text: arrA.slice(endA).join('') }] : [];
    if (midA.length * midB.length > 90000) {
      const res = [...prefix];
      if (midA.length) res.push({ type: 'del', text: midA.join('') });
      if (midB.length) res.push({ type: 'add', text: midB.join('') });
      return res.concat(suffix);
    }
    const m = midA.length, n = midB.length;
    const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = midA[i] === midB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const ops = [];
    const pushOp = (type, ch) => {
      if (ops.length && ops[ops.length - 1].type === type) ops[ops.length - 1].text += ch;
      else ops.push({ type, text: ch });
    };
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) { pushOp('eq', midA[i]); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { pushOp('del', midA[i]); i++; }
      else { pushOp('add', midB[j]); j++; }
    }
    while (i < m) pushOp('del', midA[i++]);
    while (j < n) pushOp('add', midB[j++]);
    return prefix.concat(ops, suffix);
  }

  function diffText(before, after) {
    const aLines = splitLines(before), bLines = splitLines(after);
    let pre = 0;
    while (pre < aLines.length && pre < bLines.length && aLines[pre] === bLines[pre]) pre++;
    let sufA = aLines.length, sufB = bLines.length;
    while (sufA > pre && sufB > pre && aLines[sufA - 1] === bLines[sufB - 1]) { sufA--; sufB--; }
    const rows = [];
    for (let k = 0; k < pre; k++) rows.push({ type: 'eq', oldLine: k + 1, newLine: k + 1, text: aLines[k] });
    const midA = aLines.slice(pre, sufA), midB = bLines.slice(pre, sufB);
    const m = midA.length, n = midB.length, rawMid = [];
    if (m * n <= 250000) {
      const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
      for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
          dp[i][j] = midA[i] === midB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      let i = 0, j = 0;
      while (i < m && j < n) {
        if (midA[i] === midB[j]) { rawMid.push({ type: 'eq', oldLine: pre + i + 1, newLine: pre + j + 1, text: midA[i] }); i++; j++; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { rawMid.push({ type: 'del', oldLine: pre + i + 1, newLine: null, text: midA[i] }); i++; }
        else { rawMid.push({ type: 'add', oldLine: null, newLine: pre + j + 1, text: midB[j] }); j++; }
      }
      while (i < m) rawMid.push({ type: 'del', oldLine: pre + i + 1, newLine: null, text: midA[i++] });
      while (j < n) rawMid.push({ type: 'add', oldLine: null, newLine: pre + j + 1, text: midB[j++] });
    } else {
      for (let i = 0; i < m; i++) rawMid.push({ type: 'del', oldLine: pre + i + 1, newLine: null, text: midA[i] });
      for (let j = 0; j < n; j++) rawMid.push({ type: 'add', oldLine: null, newLine: pre + j + 1, text: midB[j] });
    }
    let idx = 0;
    while (idx < rawMid.length) {
      if (rawMid[idx].type !== 'del') { rows.push(rawMid[idx++]); continue; }
      const dels = [], adds = [];
      while (idx < rawMid.length && rawMid[idx].type === 'del') dels.push(rawMid[idx++]);
      while (idx < rawMid.length && rawMid[idx].type === 'add') adds.push(rawMid[idx++]);
      const pairCount = Math.min(dels.length, adds.length);
      for (let k = 0; k < pairCount; k++) {
        const parts = diffInline(dels[k].text, adds[k].text);
        dels[k].parts = parts.filter(p => p.type !== 'add');
        adds[k].parts = parts.filter(p => p.type !== 'del');
      }
      for (const d of dels) rows.push(d);
      for (const a of adds) rows.push(a);
    }
    for (let k = 0; k < aLines.length - sufA; k++) {
      rows.push({ type: 'eq', oldLine: sufA + k + 1, newLine: sufB + k + 1, text: aLines[sufA + k] });
    }
    let added = 0, removed = 0, unchanged = 0;
    for (const r of rows) { if (r.type === 'add') added++; else if (r.type === 'del') removed++; else unchanged++; }
    return { rows, stats: { added, removed, unchanged } };
  }

  /* ---------- 12. 方案与 Plan.ini 导入 ---------- */
  function fmtDate(d) {
    const dt = d || new Date();
    const p = n => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())} ${p(dt.getHours())}:${p(dt.getMinutes())}:${p(dt.getSeconds())}`;
  }

  const STEP_DEFS = [
    { id: 'cleanInvisible', cat: '清理', label: '清理隐形字符与 NBSP', params: [] },
    { id: 'removeAllSpaces', cat: '空格', label: '去除所有空格', params: [] },
    { id: 'removeCjkSpaces', cat: '空格', label: '仅删中文间空格（保留英文间距）', params: [] },
    { id: 'panguSpacing', cat: '空格', label: '中英文/数字之间加空格', params: [] },
    { id: 'removeHalfSpaces', cat: '空格', label: '去除所有半角空格', params: [] },
    { id: 'removeFullSpaces', cat: '空格', label: '去除所有全角空格', params: [] },
    { id: 'removeTabs', cat: '空格', label: '去除所有跳格', params: [] },
    { id: 'trimBoth', cat: '空格', label: '去除段落首尾空格', params: ['kind'] },
    { id: 'trimStart', cat: '空格', label: '去除段首空格', params: ['kind'] },
    { id: 'trimEnd', cat: '空格', label: '去除段尾空格', params: ['kind'] },
    { id: 'indent', cat: '段落', label: '段首缩进', params: ['unit', 'count'] },
    { id: 'fixPdfBreaks', cat: '段落', label: '修复 PDF 硬断行', params: [] },
    { id: 'removeBlank', cat: '段落', label: '去除段落间空行', params: [] },
    { id: 'mergeBlank', cat: '段落', label: '合并空行', params: [] },
    { id: 'singleBlank', cat: '段落', label: '只空一行', params: [] },
    { id: 'mergePara', cat: '段落', label: '合并段落', params: [] },
    { id: 'mergeLines', cat: '段落', label: '合并行', params: [] },
    { id: 'reflow', cat: '段落', label: '重新分行', params: ['width'] },
    { id: 'addBlank', cat: '段落', label: '段间加空行', params: [] },
    { id: 'renumberLists', cat: '段落', label: '有序列表自动重编号', params: [] },
    { id: 'dedupeLines', cat: '清理', label: '删除重复行', params: [] },
    { id: 'sortLines', cat: '清理', label: '按行排序', params: ['dir'] },
    { id: 'punct5', cat: '标点', label: '智能标点互转（保护网址/小数/列表）', params: ['dir'] },
    { id: 'normalizePunct', cat: '标点', label: '省略号/破折号与重复标点规范化', params: [] },
    { id: 'punctPeriod', cat: '标点', label: '转换句号', params: ['dir'] },
    { id: 'punctQuotes', cat: '标点', label: '转换引号', params: ['dir'] },
    { id: 'reverseQuotes', cat: '标点', label: '逆转引号', params: ['which'] },
    { id: 'quoteStyle', cat: '标点', label: '引号样式转换', params: ['style'] },
    { id: 'punctBrackets', cat: '标点', label: '转换括号', params: ['dir'] },
    { id: 'full2half', cat: '内码', label: '全角转半角', params: [] },
    { id: 'half2full', cat: '内码', label: '半角转全角', params: [] },
    { id: 'full2halfAlnum', cat: '内码', label: '全角字母数字转半角', params: [] },
    { id: 't2s', cat: '繁简', label: '繁体转简体（词组级）', params: [] },
    { id: 's2t', cat: '繁简', label: '简体转繁体（通用）', params: [] },
    { id: 's2tw', cat: '繁简', label: '简体转台湾正体', params: [] },
    { id: 's2twp', cat: '繁简', label: '简体转台湾正体（含用词）', params: [] },
    { id: 's2hk', cat: '繁简', label: '简体转香港繁体', params: [] },
    { id: 'tw2sp', cat: '繁简', label: '台湾正体转大陆简体（含用词）', params: [] },
    { id: 'htmlToText', cat: '内码', label: 'HTML 转换为纯文本', params: [] },
    { id: 'textToHtml', cat: '内码', label: '纯文本转换为 HTML', params: [] },
    { id: 'markdownToText', cat: '清理', label: 'Markdown 去格式转纯文本', params: [] },
    { id: 'maskSensitive', cat: '清理', label: '本地敏感信息脱敏', params: [] },
    { id: 'deleteLines', cat: '调整', label: '删除文件首/尾若干行', params: ['from', 'n'] },
    { id: 'reindentCpp', cat: '调整', label: '整理 C/C++ 源代码', params: [] },
    { id: 'replacePairs', cat: '替换', label: '多关键字替换', params: ['find', 'repl', 'delim'] }
  ];
  const STEP_BY_ID = {};
  for (const d of STEP_DEFS) STEP_BY_ID[d.id] = d;

  function runStep(text, step, cfg) {
    if (step && step.enabled === false) return text;
    const c = cfg || {}, p = (step && step.params) || {};
    switch (step.id) {
      case 'cleanInvisible': return cleanInvisible(text);
      case 'removeAllSpaces': return removeSpaces(text, 'all');
      case 'removeCjkSpaces': return removeCjkSpaces(text);
      case 'panguSpacing': return panguSpacing(text);
      case 'removeHalfSpaces': return removeSpaces(text, 'half');
      case 'removeFullSpaces': return removeSpaces(text, 'full');
      case 'removeTabs': return removeSpaces(text, 'tab');
      case 'trimBoth': return trimParagraphs(text, 'both', p.kind || 'all');
      case 'trimStart': return trimParagraphs(text, 'start', p.kind || 'all');
      case 'trimEnd': return trimParagraphs(text, 'end', p.kind || 'all');
      case 'indent': {
        let count = p.count;
        if (count === undefined || count === null) count = c.indentCount || 2;
        return indentParagraphs(text, p.unit || c.indentUnit || 'full', count);
      }
      case 'fixPdfBreaks': return fixPdfLineBreaks(text);
      case 'removeBlank': return removeBlankLines(text);
      case 'mergeBlank': return mergeBlankLines(text);
      case 'singleBlank': return singleBlankLine(text);
      case 'mergePara': return mergeParagraphs(text);
      case 'mergeLines': return mergeLines(text);
      case 'reflow': return reflow(text, p.width || c.lineBytes || 60);
      case 'addBlank': return addBlankBetween(text);
      case 'renumberLists': return renumberLists(text);
      case 'dedupeLines': return dedupeLines(text, true);
      case 'sortLines': return sortLines(text, p.dir || 'asc');
      case 'punct5': return convertFive(text, p.dir || 'half2full');
      case 'normalizePunct': return normalizePunctuation(text);
      case 'punctPeriod': return convertChars(text, p.dir || 'half2full', ['.', '。']);
      case 'punctQuotes': return convertQuotes(text, p.dir || 'half2full');
      case 'reverseQuotes': return reverseQuotes(text, p.which || 'both');
      case 'quoteStyle': return mapQuoteStyle(text, QUOTE_PAIRS[p.style] || []);
      case 'punctBrackets': return convertChars(text, p.dir || 'half2full', p.dir === 'full2half' ? ['（', '）', '［', '］', '｛', '｝', '＜', '＞'] : ['(', ')', '[', ']', '{', '}', '<', '>']);
      case 'full2half': return fullwidthToHalfwidth(text);
      case 'half2full': return halfwidthToFullwidth(text);
      case 'full2halfAlnum': return convertAlnum(text, 'full2half-alnum');
      case 't2s': return convertChinese(text, 't2s');
      case 's2t': return convertChinese(text, 's2t');
      case 's2tw': return convertChinese(text, 's2tw');
      case 's2twp': return convertChinese(text, 's2twp');
      case 's2hk': return convertChinese(text, 's2hk');
      case 'tw2sp': return convertChinese(text, 'tw2sp');
      case 'htmlToText': return htmlToText(text);
      case 'textToHtml': return textToHtml(text, true);
      case 'markdownToText': return markdownToText(text);
      case 'maskSensitive': return maskSensitive(text);
      case 'deleteLines': return deleteLines(text, p.n || 0, p.from || 'start');
      case 'reindentCpp': return reindentCpp(text);
      case 'replacePairs': return multiReplace(text, p.find || '', p.repl || '', { delim: p.delim || '/' });
      default: return text;
    }
  }
  function runScheme(text, scheme, cfg) {
    const c = cfg || {};
    let out = text;
    for (const st of (scheme && scheme.steps) || []) out = runStep(out, st, c);
    return out;
  }

  function mapPlanIniStep(rec) {
    const id = Number(rec.ID);
    if (!id) return null;
    const int1 = rec.Int1 !== undefined ? Number(rec.Int1) : undefined;
    const int2 = rec.Int2 !== undefined ? Number(rec.Int2) : undefined;
    const dir = int1 === 1 ? 'full2half' : 'half2full';
    switch (id) {
      case 32793: return { id: 'htmlToText', params: {} };
      case 32796: return { id: 'textToHtml', params: {} };
      case 61204: return { id: 'removeAllSpaces', params: {} };
      case 61205: return { id: 'removeHalfSpaces', params: {} };
      case 61206: return { id: 'removeFullSpaces', params: {} };
      case 61207: return { id: 'removeTabs', params: {} };
      case 61208: return { id: 'trimBoth', params: {} };
      case 61209: return { id: 'trimStart', params: {} };
      case 61210: return { id: 'trimStart', params: { kind: 'half' } };
      case 61211: return { id: 'trimStart', params: { kind: 'full' } };
      case 61212: return { id: 'trimStart', params: { kind: 'tab' } };
      case 61213: return { id: 'indent', params: { unit: ({ 1: 'half', 2: 'full', 3: 'tab' })[int1] || 'full', count: int2 !== undefined ? int2 : 2 } };
      case 61214: return { id: 'indent', params: { unit: 'half', count: 1 } };
      case 61215: return { id: 'removeBlank', params: {} };
      case 61216: return { id: 'mergeBlank', params: {} };
      case 61217: return { id: 'singleBlank', params: {} };
      case 61218: return { id: 'mergePara', params: {} };
      case 61219: return { id: 'mergeLines', params: {} };
      case 61220: return { id: 'reflow', params: { width: int1 || 60 } };
      case 61221: return { id: 'addBlank', params: {} };
      case 61229: return { id: 'punct5', params: { dir } };
      case 61230: return { id: 'punctQuotes', params: { dir } };
      case 61231: return { id: 'punctQuotes', params: { dir } };
      case 61233: return { id: 'punctPeriod', params: { dir } };
      case 61234: return { id: 'reverseQuotes', params: { which: 'both' } };
      case 61235: return { id: 'reverseQuotes', params: { which: 'double' } };
      case 61236: return { id: 'reverseQuotes', params: { which: 'single' } };
      case 61237: return { id: 'half2full', params: {} };
      case 61238: return { id: 'full2half', params: {} };
      case 61239: return { id: 't2s', params: {} };
      case 61240: return { id: 's2t', params: {} };
      case 61255: return { id: 'replacePairs', params: { find: rec.Str1 || '', repl: rec.Str2 || '', delim: '/' } };
      case 61263: return { id: 'reindentCpp', params: {} };
      case 61323: return { id: 'trimEnd', params: {} };
      case 61324: return { id: 'indent', params: { unit: 'full', count: 1 } };
      case 61325: return { id: 'indent', params: { unit: 'tab', count: 1 } };
      case 61327: return { id: 'punctBrackets', params: { dir } };
      case 61334: return { id: 'quoteStyle', params: { style: '「」→“”' } };
      case 61335: return { id: 'quoteStyle', params: { style: '『』→“”' } };
      case 61336: return { id: 'quoteStyle', params: { style: '「」→‘’' } };
      case 61337: return { id: 'quoteStyle', params: { style: '『』→‘’' } };
      case 61338: return { id: 'quoteStyle', params: { style: '“”→「」' } };
      case 61339: return { id: 'quoteStyle', params: { style: '“”→『』' } };
      case 61340: return { id: 'quoteStyle', params: { style: '‘’→「」' } };
      case 61341: return { id: 'quoteStyle', params: { style: '‘’→『』' } };
      case 61342: return { id: 'quoteStyle', params: { style: '<>→《》' } };
      case 61352: return { id: 'deleteLines', params: { from: 'start', n: int1 || 0 } };
      case 61353:
      case 61354: return { id: 'deleteLines', params: { from: 'end', n: int1 || 0 } };
      default: return null;
    }
  }

  function parsePlanIni(iniText) {
    const sections = Object.create(null);
    let cur = null;
    for (const raw of splitLines(iniText)) {
      const line = raw.trim();
      if (!line || line.startsWith(';') || line.startsWith('#')) continue;
      const secMatch = line.match(/^\[([^\]]+)\]$/);
      if (secMatch) {
        cur = secMatch[1].trim();
        if (!sections[cur]) sections[cur] = Object.create(null);
        continue;
      }
      if (!cur) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      sections[cur][line.slice(0, eq).trim()] = line.slice(eq + 1);
    }
    const fix = sections.Fix || {};
    const num = Number(fix.Num) || 10;
    const schemes = [];
    for (let i = 1; i <= num; i++) {
      const name = (fix[`Name${i}`] || '').trim();
      if (!name) continue;
      const steps = [], warnings = [];
      const stepKeys = Object.keys(sections)
        .map(k => { const m = k.match(new RegExp(`^${i}-(\\d+)$`)); return m ? { key: k, order: Number(m[1]) } : null; })
        .filter(Boolean).sort((a, b) => a.order - b.order);
      for (const item of stepKeys) {
        const rec = sections[item.key], id = Number(rec.ID);
        if (!id) continue;
        const mapped = mapPlanIniStep(rec);
        if (mapped) steps.push(mapped); else warnings.push(`未映射的原版步骤 ID=${id}`);
      }
      if (steps.length) schemes.push({ name, steps, warnings });
    }
    return schemes;
  }

  const BUILTIN_SCHEMES = [
    { name: '报告公文规范', steps: [
      { id: 'cleanInvisible' }, { id: 'fixPdfBreaks' },
      { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'punctQuotes', params: { dir: 'half2full' } },
      { id: 'normalizePunct' }, { id: 'removeCjkSpaces' },
      { id: 'trimBoth' }, { id: 'removeBlank' },
      { id: 'indent', params: { unit: 'full', count: 2 } }, { id: 'trimEnd' }
    ] },
    { name: '公众号阅读版', steps: [
      { id: 'cleanInvisible' }, { id: 'fixPdfBreaks' },
      { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'punctQuotes', params: { dir: 'half2full' } },
      { id: 'normalizePunct' }, { id: 'removeCjkSpaces' },
      { id: 'panguSpacing' }, { id: 'trimBoth' }, { id: 'singleBlank' }
    ] },
    { name: 'PDF 断行修复', steps: [
      { id: 'cleanInvisible' }, { id: 'trimBoth' }, { id: 'fixPdfBreaks' },
      { id: 'removeCjkSpaces' }, { id: 'mergeBlank' }
    ] },
    { name: '简体文', steps: [
      { id: 'trimBoth' }, { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'indent', params: { unit: 'full', count: 2 } }, { id: 'trimEnd' }
    ] },
    { name: '繁转简', steps: [
      { id: 'trimBoth' }, { id: 't2s' }, { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'indent', params: { unit: 'full', count: 2 } }, { id: 'trimEnd' }
    ] },
    { name: '重整段落', steps: [
      { id: 'mergeBlank' }, { id: 'trimBoth' }, { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'indent', params: { unit: 'full', count: 2 } }, { id: 'trimEnd' }
    ] },
    { name: '固定宽度', steps: [
      { id: 'trimBoth' }, { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'indent', params: { unit: 'full', count: 2 } }, { id: 'trimEnd' },
      { id: 'reflow', params: { width: 80 } }
    ] },
    { name: 'Htm转文本', steps: [
      { id: 'quoteStyle', params: { style: '「」→“”' } }, { id: 'quoteStyle', params: { style: '『』→“”' } },
      { id: 'htmlToText' }, { id: 'removeAllSpaces' }, { id: 'trimBoth' },
      { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'indent', params: { unit: 'full', count: 2 } }, { id: 'trimEnd' }
    ] }
  ];

  const SPECIAL_TABLES = {
    '标点': '，。、；：？！“”‘’（）【】《》〈〉「」『』〔〕…—～·',
    '数字序号': '①②③④⑤⑥⑦⑧⑨⑩⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽㈠㈡㈢㈣㈤㈥㈦㈧㈨㈩ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ',
    '中文数字': '〇一二三四五六七八九十百千万亿零壹贰叁肆伍陆柒捌玖拾佰仟萬億',
    '特殊符号': '★☆※§№℃℉←↑→↓↔↕√×÷±≈≠≤≥∞♂♀♪♫◆◇■□▲△▼▽●○◎',
    '数学符号': '＋－×÷＝≠≈≡≤≥＜＞±∝∞∑∏√∟∠△⊙∫∮∈∉∪∩⊂⊃⊆⊇',
    '希腊字母': 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψω',
    '俄文字母': 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя',
    '注音符号': 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ',
    '制表符': '─│┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬┏┓┗┛┣┫┳┻╋'
  };

  const TE = {
    normalizeNewlines, splitLines, byteLength, removeSpaces, cleanInvisible, removeCjkSpaces, panguSpacing,
    trimParagraphs, indentParagraphs, fixPdfLineBreaks, dedupeLines, sortLines, renumberLists,
    maskSensitive, extractInfo, findMatches, findReplace,
    removeBlankLines, mergeBlankLines, singleBlankLine, addBlankBetween, mergeParagraphs, mergeLines, reflow,
    H2F, F2H, QUOTE_PAIRS, convertChars, convertFive, normalizePunctuation, convertQuotes, reverseQuotes, mapQuoteStyle,
    fullwidthToHalfwidth, halfwidthToFullwidth, convertAlnum, convertChinese, t2s, s2t, numberToChinese,
    textToHtml, htmlToText, markdownToText, stats, analyzeText, splitKeywords, replaceAll, multiReplace, boundaryReplace,
    insertAtParagraphs, deleteLines, reindentCpp, fmtDate,
    lintText, diffText, diffInline, parsePlanIni,
    STEP_DEFS, STEP_BY_ID, runStep, runScheme, BUILTIN_SCHEMES, SPECIAL_TABLES
  };

  if (typeof module === 'undefined' || !module.exports) {
    root.TE = TE;
    return;
  }
  module.exports = TE;
})(typeof globalThis === 'undefined' ? this : globalThis);
