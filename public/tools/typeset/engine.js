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

  /* ---------- 1. 空格整理 ---------- */
  function removeSpaces(text, mode) {
    const m = mode || 'all';
    let re;
    if (m === 'half') re = / /g;
    else if (m === 'full') re = /\u3000/g;
    else if (m === 'tab') re = /\t/g;
    else re = /[ \t\u3000]/g;
    return text.replace(re, '');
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
  function removeBlankLines(text) {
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

  /* ---------- 3. 标点 ---------- */
  const H2F = {
    ',': '，', ';': '；', ':': '：', '?': '？', '!': '！', '.': '。',
    '(': '（', ')': '）', '[': '［', ']': '］', '{': '｛', '}': '｝', '<': '＜', '>': '＞'
  };
  const F2H = {};
  for (const k of Object.keys(H2F)) F2H[H2F[k]] = k;

  const FIVE = [',', ';', ':', '?', '!', '.'];

  function convertChars(text, dir, chars) {
    const map = dir === 'full2half' ? F2H : H2F;
    let out = '';
    for (const ch of text) out += (chars.includes(ch) && map[ch]) ? map[ch] : ch;
    return out;
  }

  function convertFive(text, dir) {
    return convertChars(text, dir, dir === 'full2half' ? FIVE.map(c => H2F[c]) : FIVE);
  }

  function convertQuotes(text, dir) {
    if (dir === 'full2half') {
      return text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    }
    const lines = normalizeNewlines(text).split('\n');
    const out = lines.map(line => {
      let dq = true, sq = true, res = '';
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { res += dq ? '“' : '”'; dq = !dq; }
        else if (ch === "'") {
          const prev = line[i - 1] || '', next = line[i + 1] || '';
          if (/[A-Za-z]/.test(prev) && /[A-Za-z]/.test(next)) res += "'";
          else { res += sq ? '‘' : '’'; sq = !sq; }
        } else res += ch;
      }
      return res;
    });
    return out.join('\n');
  }

  function mapQuoteStyle(text, pairs) {
    if (pairs === QUOTE_PAIRS['<>→《》']) return text.replace(/<<|</g, '《').replace(/>>|>/g, '》');
    let out = '';
    for (const ch of text) {
      let hit = ch;
      for (const [a, b] of pairs) { if (ch === a) { hit = b; break; } if (ch === b) { hit = a; break; } }
      out += hit;
    }
    return out;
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

  function reverseQuotes(text, which) {
    if (which === 'double') return text.replace(/[“”]/g, c => c === '“' ? '”' : '“');
    if (which === 'single') return text.replace(/[‘’]/g, c => c === '‘' ? '’' : '‘');
    return text.replace(/[“”‘’]/g, c => ({ '“': '”', '”': '“', '‘': '’', '’': '‘' }[c]));
  }

  /* ---------- 4. 代码/字符转换 ---------- */
  function fullwidthToHalfwidth(text) {
    let out = '';
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp === 0x3000) out += ' ';
      else if (cp >= 0xff01 && cp <= 0xff5e) out += String.fromCharCode(cp - 0xfee0);
      else out += ch;
    }
    return out;
  }
  function halfwidthToFullwidth(text) {
    let out = '';
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp === 0x20) out += FULL_SPACE;
      else if (cp >= 0x21 && cp <= 0x7e) out += String.fromCharCode(cp + 0xfee0);
      else out += ch;
    }
    return out;
  }
  function convertAlnum(text, kind) {
    if (kind === 'full2half-letter') return text.replace(/[Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (kind === 'half2full-letter') return text.replace(/[A-Za-z]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
    if (kind === 'full2half-digit') return text.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (kind === 'half2full-digit') return text.replace(/[0-9]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
    if (kind === 'upper') return text.replace(/[a-z]/g, c => c.toUpperCase());
    if (kind === 'lower') return text.replace(/[A-Z]/g, c => c.toLowerCase());
    return text;
  }

  function t2s(text) {
    const d = (root.TE_DICT || {})['t2s'];
    if (!d) return text;
    let out = '';
    for (const ch of text) out += d[ch] || ch;
    return out;
  }
  function s2t(text) {
    const d = (root.TE_DICT || {})['s2t'];
    if (!d) return text;
    let out = '';
    for (const ch of text) out += d[ch] || ch;
    return out;
  }

  function numberToChinese(num) {
    const digits = '零一二三四五六七八九';
    const units = ['', '十', '百', '千'];
    const bigUnits = ['', '万', '亿', '兆'];
    let s = String(num).replace(/[^0-9]/g, '');
    if (!s) return '';
    s = s.replace(/^0+/, '') || '0';
    if (s === '0') return '零';
    let out = '', zero = false, groupIdx = 0;
    for (let end = s.length; end > 0; end -= 4, groupIdx++) {
      const group = s.slice(Math.max(0, end - 4), end);
      let g = '', gz = false;
      for (let i = 0; i < group.length; i++) {
        const d = Number(group[i]);
        const pos = group.length - 1 - i;
        if (d === 0) { gz = true; }
        else {
          if (gz || (zero && i === 0)) g += digits[0];
          gz = false; zero = false;
          let dStr = digits[d];
          if (d === 1 && pos === 1 && i === 0 && groupIdx === 0) dStr = '';
          g += `${dStr}${units[pos]}`;
        }
      }
      if (g) out = `${g}${bigUnits[groupIdx]}${out}`;
      if (gz && out) zero = true;
    }
    return out.replace(/零+/g, '零').replace(/零$/, '');
  }

  /* ---------- 5. HTML / 文本 ---------- */
  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function textToHtml(text, wholeDoc) {
    const lines = splitLines(text).map(line =>
      escapeHtml(line).replace(/\t/g, '&nbsp;&nbsp;&nbsp;&nbsp;').replace(/ /g, '&nbsp;')
    );
    const body = lines.map(l => `${l}<br>`).join('\n');
    if (wholeDoc === false) return body;
    return `<Html>\n${body}\n</Html>\n`;
  }
  function decodeEntities(s) {
    return s.replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"').replace(/&amp;/gi, '&')
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
  }
  function htmlToText(html) {
    let s = normalizeNewlines(html);
    s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h[1-6])\s*>/gi, '\n');
    // 与原程序一致：以 <...> 粗略剔除标签（属性中的 > 可能残留，属已知限制）
    s = s.replace(/<[^>]*>/g, '');
    s = decodeEntities(s);
    s = s.split('\n').map(l => l.replace(/[ \t]+$/g, '')).join('\n');
    s = s.replace(/^\s*\n+/, '').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '');
    return s;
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
    let full = 0, half = 0, lines = 0;
    for (const ch of text) {
      if (ch === '\r') continue;
      if (ch === '\n') { lines++; continue; }
      if (ch.codePointAt(0) > 127) full++; else half++;
    }
    const bytes = full * 2 + half + lines * 2;
    const kw = {};
    for (const k of splitKeywords(keywords, delim)) kw[k] = countOccurrences(text, k);
    return { full, half, lines, bytes, keywords: kw };
  }

  /* ---------- 7. 查找替换 ---------- */
  function replaceAll(text, find, repl, opts) {
    const o = opts || {};
    if (!find) return text;
    let found = find, hay = text;
    if (!o.matchCase) { found = find.toLowerCase(); hay = text.toLowerCase(); }
    let out = '', pos = 0;
    while (true) {
      const i = hay.indexOf(found, pos);
      if (i === -1) break;
      out += `${text.slice(pos, i)}${repl || ''}`;
      pos = i + found.length;
    }
    return `${out}${text.slice(pos)}`;
  }
  function multiReplace(text, findList, replList, opts) {
    const finds = splitKeywords(findList, opts && opts.delim);
    const repls = splitKeywords(replList, opts && opts.delim);
    let out = text;
    for (let i = 0; i < finds.length; i++) out = replaceAll(out, finds[i], repls[i] || '', opts);
    return out;
  }
  function boundaryReplace(text, upper, lower, repl) {
    if (!upper || !lower) return text;
    let out = '', pos = 0;
    while (true) {
      const a = text.indexOf(upper, pos);
      if (a === -1) break;
      const b = text.indexOf(lower, a + upper.length);
      if (b === -1) break;
      out += `${text.slice(pos, a)}${repl || ''}`;
      pos = b + lower.length;
    }
    return `${out}${text.slice(pos)}`;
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

  function reindentCpp(text) {
    const lines = splitLines(text);
    let level = 0;
    const closes = /^[})]/;
    return lines.map(raw => {
      const t = raw.trim();
      if (t === '') return '';
      let lv = level;
      if (closes.test(t)) lv = Math.max(0, lv - 1);
      const res = `${'\t'.repeat(lv)}${t}`;
      const openCount = (t.match(/{/g) || []).length + (t.match(/\(/g) || []).length;
      const closeCount = (t.match(/}/g) || []).length + (t.match(/\)/g) || []).length;
      level = Math.max(0, level + openCount - closeCount);
      return res;
    }).join('\n');
  }

  /* ---------- 9. 新增实用整理（智能中文空格 / 中英间距 / PDF 断行 / 去重 / 排序 / 查找替换） ---------- */
  const CJK_RE = '[\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]';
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
    let out = normalizeNewlines(text);
    const cjkToAlnum = new RegExp(`(${HAN_RE})([A-Za-z0-9])`, 'g');
    const alnumToCjk = new RegExp(`([A-Za-z0-9%])(${HAN_RE})`, 'g');
    out = out.replace(cjkToAlnum, '$1 $2').replace(alnumToCjk, '$1 $2');
    out = out.replace(new RegExp(`(${HAN_RE})[ \\t]{2,}([A-Za-z0-9])`, 'g'), '$1 $2');
    out = out.replace(new RegExp(`([A-Za-z0-9%])[ \\t]{2,}(${HAN_RE})`, 'g'), '$1 $2');
    return out;
  }

  function fixPdfLineBreaks(text) {
    const lines = splitLines(text);
    const out = [];
    const endSentenceRe = /[。！？：；…!?:;]”?’?$/;
    const listStartRe = /^(\s*)((?:\d+[\.\)、]|[（(][一二三四五六七八九十\d]+[）)]|[一二三四五六七八九十]+、|[-*•·▪■◆]|#{1,6}\s))/;
    const isAsciiChar = ch => /[A-Za-z0-9.,;:!?()[\]{}'"%/-]/.test(ch);

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();
      if (trimmed === '') {
        if (out.length && out[out.length - 1] !== '') out.push('');
        continue;
      }
      if (out.length === 0 || out[out.length - 1] === '') {
        out.push(trimmed);
        continue;
      }
      const prev = out[out.length - 1];
      const isNewBlock =
        endSentenceRe.test(prev) ||
        listStartRe.test(raw) ||
        /^\u3000{2}/.test(raw);
      if (isNewBlock) {
        out.push(trimmed);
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
      if (line.trim() === '') {
        if (keepBlanks) out.push(line);
        continue;
      }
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

  function findReplace(text, find, repl, opts = {}) {
    const source = String(text);
    const needle = String(find || '');
    if (!needle) return { text: source, count: 0 };
    const replacement = String(repl || '');
    const flags = opts.matchCase ? 'g' : 'gi';
    let re;
    if (opts.regex) {
      re = new RegExp(needle, flags);
    } else {
      const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      re = new RegExp(escaped, flags);
    }
    let count = 0;
    const result = source.replace(re, (...args) => {
      count += 1;
      if (opts.regex) {
        return replacement.replace(/\$([0-9&])/g, (_, g) => {
          if (g === '&') return args[0];
          const idx = Number(g);
          return idx === 0 ? args[0] : (args[idx] ?? '');
        });
      }
      return replacement;
    });
    return { text: result, count };
  }

  /* ---------- 10. 方案 (Plan.ini 风格) ---------- */
  function fmtDate(d) {
    const dt = d || new Date();
    const p = n => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())} ${p(dt.getHours())}:${p(dt.getMinutes())}:${p(dt.getSeconds())}`;
  }

  const STEP_DEFS = [
    { id: 'removeAllSpaces', cat: '空格', label: '去除所有空格', params: [] },
    { id: 'removeCjkSpaces', cat: '空格', label: '仅删中文间空格（保留英文间距）', params: [] },
    { id: 'panguSpacing', cat: '空格', label: '中英文/数字之间加空格', params: [] },
    { id: 'removeHalfSpaces', cat: '空格', label: '去除所有半角空格', params: [] },
    { id: 'removeFullSpaces', cat: '空格', label: '去除所有全角空格', params: [] },
    { id: 'removeTabs', cat: '空格', label: '去除所有跳格', params: [] },
    { id: 'trimBoth', cat: '空格', label: '去除段落首尾空格', params: [] },
    { id: 'trimStart', cat: '空格', label: '去除段首空格', params: [] },
    { id: 'trimEnd', cat: '空格', label: '去除段尾空格', params: [] },
    { id: 'indent', cat: '段落', label: '段首缩进', params: ['unit', 'count'] },
    { id: 'fixPdfBreaks', cat: '段落', label: '修复 PDF 硬断行', params: [] },
    { id: 'removeBlank', cat: '段落', label: '去除段落间空行', params: [] },
    { id: 'mergeBlank', cat: '段落', label: '合并空行', params: [] },
    { id: 'singleBlank', cat: '段落', label: '只空一行', params: [] },
    { id: 'mergePara', cat: '段落', label: '合并段落', params: [] },
    { id: 'mergeLines', cat: '段落', label: '合并行', params: [] },
    { id: 'reflow', cat: '段落', label: '重新分行', params: ['width'] },
    { id: 'addBlank', cat: '段落', label: '段间加空行', params: [] },
    { id: 'dedupeLines', cat: '清理', label: '删除重复行', params: [] },
    { id: 'sortLines', cat: '清理', label: '按行排序', params: ['dir'] },
    { id: 'punct5', cat: '标点', label: '半角标点转全角(五类)', params: ['dir'] },
    { id: 'punctPeriod', cat: '标点', label: '转换句号', params: ['dir'] },
    { id: 'punctQuotes', cat: '标点', label: '转换引号', params: ['dir'] },
    { id: 'reverseQuotes', cat: '标点', label: '逆转引号', params: ['which'] },
    { id: 'quoteStyle', cat: '标点', label: '引号样式转换', params: ['style'] },
    { id: 'punctBrackets', cat: '标点', label: '转换括号', params: ['dir'] },
    { id: 't2s', cat: '内码', label: '繁体转简体', params: [] },
    { id: 's2t', cat: '内码', label: '简体转繁体', params: [] },
    { id: 'htmlToText', cat: '内码', label: 'Htm转换为Txt', params: [] },
    { id: 'textToHtml', cat: '内码', label: 'Txt转换为Htm', params: [] },
    { id: 'deleteLines', cat: '调整', label: '删除文件首/尾若干行', params: ['from', 'n'] },
    { id: 'reindentCpp', cat: '调整', label: '整理C/C++源代码', params: [] },
    { id: 'replacePairs', cat: '替换', label: '多关键字替换', params: ['find', 'repl', 'delim'] }
  ];
  const STEP_BY_ID = {};
  for (const d of STEP_DEFS) STEP_BY_ID[d.id] = d;

  function runStep(text, step, cfg) {
    const c = cfg || {};
    const p = step.params || {};
    switch (step.id) {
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
      case 'dedupeLines': return dedupeLines(text, true);
      case 'sortLines': return sortLines(text, p.dir || 'asc');
      case 'punct5': return convertFive(text, p.dir || 'half2full');
      case 'punctPeriod': return convertChars(text, p.dir || 'half2full', ['.', '。']);
      case 'punctQuotes': return convertQuotes(text, p.dir || 'half2full');
      case 'reverseQuotes': return reverseQuotes(text, p.which || 'both');
      case 'quoteStyle': return mapQuoteStyle(text, QUOTE_PAIRS[p.style] || []);
      case 'punctBrackets': return convertChars(text, p.dir || 'half2full', p.dir === 'full2half' ? ['（', '）', '［', '］', '｛', '｝', '＜', '＞'] : ['(', ')', '[', ']', '{', '}', '<', '>']);
      case 't2s': return t2s(text);
      case 's2t': return s2t(text);
      case 'htmlToText': return htmlToText(text);
      case 'textToHtml': return textToHtml(text, true);
      case 'deleteLines': return deleteLines(text, p.n || 0, p.from || 'start');
      case 'reindentCpp': return reindentCpp(text);
      case 'replacePairs': return multiReplace(text, p.find || '', p.repl || '', { delim: p.delim || '/' });
      default: return text;
    }
  }
  function runScheme(text, scheme, cfg) {
    const c = cfg || {};
    let out = text;
    for (const st of scheme.steps || []) out = runStep(out, st, c);
    return out;
  }

  const BUILTIN_SCHEMES = [
    { name: '报告公文规范', steps: [
      { id: 'fixPdfBreaks' }, { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'punctQuotes', params: { dir: 'half2full' } }, { id: 'removeCjkSpaces' },
      { id: 'trimBoth' }, { id: 'removeBlank' },
      { id: 'indent', params: { unit: 'full', count: 2 } }, { id: 'trimEnd' }
    ] },
    { name: '公众号阅读版', steps: [
      { id: 'fixPdfBreaks' }, { id: 'punct5', params: { dir: 'half2full' } },
      { id: 'punctQuotes', params: { dir: 'half2full' } }, { id: 'removeCjkSpaces' },
      { id: 'panguSpacing' }, { id: 'trimBoth' }, { id: 'singleBlank' }
    ] },
    { name: 'PDF 断行修复', steps: [
      { id: 'trimBoth' }, { id: 'fixPdfBreaks' }, { id: 'removeCjkSpaces' },
      { id: 'mergeBlank' }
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
    normalizeNewlines, splitLines, byteLength, removeSpaces, removeCjkSpaces, panguSpacing,
    trimParagraphs, indentParagraphs, fixPdfLineBreaks, dedupeLines, sortLines, findReplace,
    removeBlankLines, mergeBlankLines, singleBlankLine, addBlankBetween, mergeParagraphs, mergeLines, reflow,
    H2F, F2H, QUOTE_PAIRS, convertChars, convertFive, convertQuotes, reverseQuotes, mapQuoteStyle,
    fullwidthToHalfwidth, halfwidthToFullwidth, convertAlnum, t2s, s2t, numberToChinese,
    textToHtml, htmlToText, stats, splitKeywords, replaceAll, multiReplace, boundaryReplace,
    insertAtParagraphs, deleteLines, reindentCpp, fmtDate,
    STEP_DEFS, STEP_BY_ID, runStep, runScheme, BUILTIN_SCHEMES, SPECIAL_TABLES
  };

  if (typeof module === 'undefined' || !module.exports) {
    root.TE = TE;
    return;
  }
  module.exports = TE;
})(typeof globalThis === 'undefined' ? this : globalThis);
