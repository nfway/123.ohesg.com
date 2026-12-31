import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

function shortHash(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 8);
}

// 1. Check external script defer consistency, inline script syntax, and asset ?v= hashes
const toolConfigs = [
  { name: 'wechat', css: ['style.css'], js: ['themes.js', 'markdown.js', 'app.js'] },
  { name: 'typeset', css: ['style.css'], js: ['dict.js', 'engine.js', 'app.js'] },
];

for (const cfg of toolConfigs) {
  const dir = resolve(ROOT, 'public/tools', cfg.name);
  const html = readFileSync(resolve(dir, 'index.html'), 'utf8');

  // External script defer consistency (prevents P0-1)
  const extScripts = [...html.matchAll(/<script\b([^>]*\bsrc="([^"]+)"[^>]*)>/gi)];
  assert.ok(extScripts.length >= cfg.js.length, `${cfg.name}: expected >= ${cfg.js.length} external scripts`);
  const deferStates = extScripts.map((m) => /\bdefer\b/i.test(m[1]));
  assert.ok(
    deferStates.every((v) => v === deferStates[0]),
    `${cfg.name}: inconsistent defer attributes across external scripts: ${extScripts.map((m) => m[0]).join(', ')}`
  );

  // Inline JS syntax check (prevents P2-1)
  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const [, attrs, code] of inlineScripts) {
    if (/\bsrc=/i.test(attrs)) continue;
    if (/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) {
      JSON.parse(code);
      continue;
    }
    assert.doesNotThrow(() => new Function(code), `${cfg.name}: inline <script> syntax error`);
  }

  // Asset ?v= SHA-256 stamp verification (prevents P3-7)
  for (const cssFile of cfg.css) {
    const m = html.match(new RegExp(`href="${cssFile.replace('.', '\\.')}\\?v=([0-9a-f]+)"`));
    assert.ok(m, `${cfg.name}: missing ?v= stamp for ${cssFile}`);
    assert.equal(m[1], shortHash(resolve(dir, cssFile)), `${cfg.name}: stale ?v= stamp for ${cssFile}`);
  }
  for (const jsFile of cfg.js) {
    const m = html.match(new RegExp(`src="${jsFile.replace('.', '\\.')}\\?v=([0-9a-f]+)"`));
    assert.ok(m, `${cfg.name}: missing ?v= stamp for ${jsFile}`);
    assert.equal(m[1], shortHash(resolve(dir, jsFile)), `${cfg.name}: stale ?v= stamp for ${jsFile}`);
  }
}
console.log('PASS  HTML script defer consistency, inline syntax & ?v= stamps');

// 2. Test wechat/markdown.js (P2-2 table align, P2-3 loose list, XSS)
const wechatSandbox = { console };
wechatSandbox.self = wechatSandbox;
wechatSandbox.window = wechatSandbox;
wechatSandbox.globalThis = wechatSandbox;
vm.createContext(wechatSandbox);
vm.runInContext(readFileSync(resolve(ROOT, 'public/tools/wechat/themes.js'), 'utf8'), wechatSandbox);
vm.runInContext(readFileSync(resolve(ROOT, 'public/tools/wechat/markdown.js'), 'utf8'), wechatSandbox);

const MD = wechatSandbox.WeChatMarkdown;
const Themes = wechatSandbox.WeChatThemes;
assert.ok(MD && typeof MD.renderMarkdown === 'function', 'WeChatMarkdown.renderMarkdown missing');
assert.ok(Themes && Themes.DEFAULT_THEME_ID, 'WeChatThemes.DEFAULT_THEME_ID missing');

const tableOut = MD.renderMarkdown('| a | b |\n| --- | :-: |\n| 1 | 2 |', { themeId: Themes.DEFAULT_THEME_ID, footnotes: false });
assert.ok(tableOut.html.includes('<table'), 'GFM single-dash table failed to render <table>');
assert.ok(/text-align:\s*center/i.test(tableOut.html), 'GFM :-: alignment missing text-align:center');

const listOut = MD.renderMarkdown('1. 甲\n\n2. 乙', { themeId: Themes.DEFAULT_THEME_ID, footnotes: false });
const olCount = (listOut.html.match(/<ol\b/gi) || []).length;
const liCount = (listOut.html.match(/<li\b/gi) || []).length;
assert.equal(olCount, 1, `loose ordered list should produce 1 <ol>, got ${olCount}: ${listOut.html}`);
assert.equal(liCount, 2, `loose ordered list should produce 2 <li>, got ${liCount}: ${listOut.html}`);

const xssOut = MD.renderMarkdown('[x](javascript:alert(1)) <img src=x onerror=alert(1)>', { themeId: Themes.DEFAULT_THEME_ID, footnotes: false });
assert.ok(!/javascript:/i.test(xssOut.html), 'XSS javascript: URI leaked');
assert.ok(!/<img\b/i.test(xssOut.html), 'XSS raw <img> tag leaked');

assert.equal(Themes.THEMES.length, 5, `expected 5 WeChat themes, got ${Themes.THEMES.length}`);
for (const theme of Themes.THEMES) {
  const out = MD.renderMarkdown('正文段落', { themeId: theme.id, footnotes: false });
  const m = out.html.match(/^<section style="([^"]+)">/);
  assert.ok(m, `${theme.id}: output must start with <section style="...">`);
  assert.ok(m[1].includes('padding:0 10px;'), `${theme.id}: wrapper missing padding:0 10px; (${m[1]})`);
  assert.ok(m[1].includes('box-sizing:border-box;'), `${theme.id}: wrapper missing box-sizing:border-box; (${m[1]})`);
}
console.log('PASS  wechat/markdown.js GFM table, loose list, XSS & 5-theme padding tests');

// 3. Test typeset/engine.js (P2-4 year heading preservation & page noise stripping)
const typesetSandbox = { console };
typesetSandbox.self = typesetSandbox;
typesetSandbox.window = typesetSandbox;
typesetSandbox.globalThis = typesetSandbox;
vm.createContext(typesetSandbox);
vm.runInContext(readFileSync(resolve(ROOT, 'public/tools/typeset/dict.js'), 'utf8'), typesetSandbox);
vm.runInContext(readFileSync(resolve(ROOT, 'public/tools/typeset/engine.js'), 'utf8'), typesetSandbox);

const Engine = typesetSandbox.TE;
assert.ok(Engine && typeof Engine.fixPdfLineBreaks === 'function', 'TE.fixPdfLineBreaks missing');

assert.equal(
  Engine.fixPdfLineBreaks('— 2024 —\n年度报告'),
  '— 2024 —\n年度报告',
  'year separator heading should not be stripped or merged'
);
assert.equal(
  Engine.fixPdfLineBreaks('第 3 页 / 共 12 页\n正文开始'),
  '正文开始',
  'Chinese page noise line with slash+共 should be stripped'
);
assert.equal(
  Engine.fixPdfLineBreaks('- 12 -\n正文'),
  '正文',
  'numeric page noise line should be stripped'
);
console.log('PASS  typeset/engine.js fixPdfLineBreaks tests');

// 4. Check IME composition guard across Astro search pages (P1-1)
for (const rel of [
  'src/pages/index.astro',
  'src/pages/institutions/index.astro',
  'src/pages/institutions/[slug].astro',
]) {
  const src = readFileSync(resolve(ROOT, rel), 'utf8');
  assert.ok(src.includes('e.isComposing'), `${rel} missing e.isComposing guard`);
}
console.log('PASS  IME composition guards verified on 3 Astro pages');
console.log('\nALL TOOL & REGRESSION CHECKS PASSED');
