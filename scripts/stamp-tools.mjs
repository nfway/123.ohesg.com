import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TOOLS_ROOT = resolve(__dirname, '../public/tools');

const TARGETS = [
  {
    name: 'wechat',
    dir: resolve(TOOLS_ROOT, 'wechat'),
    css: ['style.css'],
    js: ['themes.js', 'markdown.js', 'app.js'],
  },
  {
    name: 'typeset',
    dir: resolve(TOOLS_ROOT, 'typeset'),
    css: ['style.css'],
    js: ['dict.js', 'engine.js', 'app.js'],
  },
];

function shortHash(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 8);
}

for (const target of TARGETS) {
  const indexPath = resolve(target.dir, 'index.html');
  const hashes = {};
  for (const f of [...target.css, ...target.js]) {
    hashes[f] = shortHash(resolve(target.dir, f));
  }
  let html = readFileSync(indexPath, 'utf8');
  for (const cssFile of target.css) {
    html = html.replace(
      new RegExp(`href="${cssFile.replace('.', '\\.')}(?:\\?v=[0-9a-f]+)?"`),
      `href="${cssFile}?v=${hashes[cssFile]}"`
    );
  }
  for (const jsFile of target.js) {
    html = html.replace(
      new RegExp(`src="${jsFile.replace('.', '\\.')}(?:\\?v=[0-9a-f]+)?"`),
      `src="${jsFile}?v=${hashes[jsFile]}"`
    );
  }
  writeFileSync(indexPath, html, 'utf8');
  console.log(`Stamped public/tools/${target.name}/index.html:`, hashes);
}
